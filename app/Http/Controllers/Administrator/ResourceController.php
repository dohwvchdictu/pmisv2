<?php

namespace App\Http\Controllers\Administrator;

use App\Admin\AdminResource;
use App\Admin\Column;
use App\Admin\Field;
use App\Admin\Registry;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Alert;
use App\Support\DataTable;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Admin lookup tables ported from PMIS v1's Filament panel: same fields,
 * rules and Shield permissions; improved UX (one list page, create / edit /
 * view in a dialog). Resources are described in App\Admin\Registry.
 *
 *   GET  /administrator/{slug}            list (?edit=ID or ?view=ID opens the dialog)
 *   POST /administrator/{slug}            create
 *   PUT  /administrator/{slug}/{record}   update
 */
class ResourceController extends Controller
{
    public function index(Request $request, string $resource, #[CurrentUser] User $user): Response
    {
        $definition = $this->resolve($resource, $user, 'view_any');
        $query = $this->query($definition);

        $search = trim($request->string('filter.search')->toString());
        if ($search !== '') {
            $this->applySearch($query, $definition, $search);
        }

        // v1 TernaryFilter on is_active: "", "1" (active only) or "0" (inactive only).
        $active = $request->string('filter.is_active')->toString();
        if (in_array($active, ['0', '1'], true) && $this->hasActiveFlag($definition)) {
            $query->where('is_active', $active === '1');
        }

        [$sortColumn, $direction] = $this->sort($request, $definition);
        if ($sortColumn !== null) {
            $query->orderBy($sortColumn, $direction);
        }

        $query->orderBy($query->getModel()->getQualifiedKeyName());

        $records = $query->paginate(DataTable::perPage($request), ['*'], 'page', max(1, $request->integer('page', 1)))
            ->withQueryString()
            ->through(fn (Model $record): array => $this->row($definition, $record));

        return Inertia::render('administrator/resource/index', [
            'resource' => $definition->toArray($user),
            // Same {data, links, meta} shape as the other DataTable pages.
            'records' => JsonResource::collection($records),
            'table' => DataTable::state($request, ''),
            'activeFilter' => $this->hasActiveFlag($definition),
            'defaults' => $this->defaults($definition),
            'options' => fn (): array => $this->options($definition),
            'dialog' => fn (): ?array => $this->dialog($request, $definition, $user),
        ]);
    }

    public function store(Request $request, string $resource, #[CurrentUser] User $user): RedirectResponse
    {
        $definition = $this->resolve($resource, $user, 'create');

        /** @var Model $record */
        $record = new $definition->model;
        $record->forceFill($this->validated($request, $definition, null))->save();

        Alert::success(__(':resource created', ['resource' => $definition->singular]));

        return to_route('administrator.resources.index', $definition->slug);
    }

    public function update(Request $request, string $resource, string $record, #[CurrentUser] User $user): RedirectResponse
    {
        $definition = $this->resolve($resource, $user, 'update');
        $model = $this->find($definition, $record);

        $model->forceFill($this->validated($request, $definition, $model))->save();

        Alert::success(__(':resource saved', ['resource' => $definition->singular]));

        return to_route('administrator.resources.index', $definition->slug);
    }

    /**
     * The record for the edit / view dialog (?edit=ID or ?view=ID).
     *
     * @return array{mode: 'edit'|'view', id: int|string, title: string, values: array<string, mixed>}|null
     */
    private function dialog(Request $request, AdminResource $definition, User $user): ?array
    {
        foreach (['edit' => 'update', 'view' => 'view'] as $mode => $ability) {
            $key = $request->string($mode)->toString();

            if ($key !== '' && $definition->can($user, $ability)) {
                $model = $this->find($definition, $key);

                return [
                    'mode' => $mode,
                    'id' => $model->getKey(),
                    'title' => $this->title($definition, $model),
                    'values' => $this->values($definition, $model),
                ];
            }
        }

        return null;
    }

    private function resolve(string $slug, User $user, string $ability): AdminResource
    {
        $definition = Registry::find($slug);
        abort_if(! $definition instanceof AdminResource, 404);
        abort_unless($definition->can($user, $ability), 403);
        abort_if($ability === 'create' && ! $definition->canCreate, 403);

        return $definition;
    }

    /**
     * @return Builder<Model>
     */
    private function query(AdminResource $definition): Builder
    {
        /** @var Builder<Model> $query */
        $query = $definition->model::query();
        $relations = array_values(array_unique(array_filter(array_map(
            fn (Column $c): ?string => str_contains($c->path, '.') ? Str::beforeLast($c->path, '.') : null,
            $definition->columns,
        ))));

        if ($relations !== []) {
            $query->with($relations);
        }

        $counts = array_values(array_map(
            fn (Column $c): string => $c->path,
            array_filter($definition->columns, fn (Column $c): bool => $c->type === 'count'),
        ));

        return $counts === [] ? $query : $query->withCount($counts);
    }

    private function hasActiveFlag(AdminResource $definition): bool
    {
        return array_any($definition->fields, fn (Field $f): bool => $f->name === 'is_active');
    }

    private function find(AdminResource $definition, string $key): Model
    {
        return $definition->model::query()->findOrFail($key);
    }

    /**
     * v1 searchable columns, OR-ed; relation columns through whereHas.
     *
     * @param  Builder<Model>  $query
     */
    private function applySearch(Builder $query, AdminResource $definition, string $search): void
    {
        $term = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search).'%';
        $columns = array_filter($definition->columns, fn (Column $c): bool => $c->searchable);

        $query->where(function (Builder $q) use ($columns, $term): void {
            foreach ($columns as $column) {
                if (str_contains($column->path, '.')) {
                    $attribute = Str::afterLast($column->path, '.');
                    $q->orWhereHas(Str::beforeLast($column->path, '.'), fn (Builder $r) => $r->where($attribute, 'like', $term));
                } else {
                    $q->orWhere($column->path, 'like', $term);
                }
            }
        });
    }

    /**
     * Only columns sortable in v1 can be sorted.
     *
     * @return array{0: string|null, 1: 'asc'|'desc'}
     */
    private function sort(Request $request, AdminResource $definition): array
    {
        $sort = $request->string('sort')->toString();
        $key = ltrim($sort, '-');

        foreach ($definition->columns as $column) {
            if ($column->sortable && ! str_contains($column->path, '.') && $column->key() === $key) {
                return [$column->type === 'count' ? $column->countAttribute() : $column->path, str_starts_with($sort, '-') ? 'desc' : 'asc'];
            }
        }

        return [null, 'asc'];
    }

    /**
     * @return array<string, mixed>
     */
    private function row(AdminResource $definition, Model $record): array
    {
        $row = ['id' => $record->getKey()];

        foreach ($definition->columns as $column) {
            $value = $column->type === 'count'
                ? (int) $record->getAttribute($column->countAttribute())
                : data_get($record, $column->path);
            $row[$column->key()] = match ($column->type) {
                'boolean' => (bool) $value,
                'datetime' => $value instanceof \DateTimeInterface ? $value->format('M j, Y H:i:s') : $value,
                default => $value,
            };
        }

        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function values(AdminResource $definition, Model $record): array
    {
        $values = [];
        foreach ($definition->fields as $field) {
            $value = $record->getAttribute($field->name);
            $values[$field->name] = $field->type === 'toggle' ? (bool) $value : $value;
        }

        return $values;
    }

    /**
     * @return array<string, mixed>
     */
    private function defaults(AdminResource $definition): array
    {
        $values = [];
        foreach ($definition->fields as $field) {
            $values[$field->name] = $field->default ?? ($field->type === 'toggle' ? false : null);
        }

        return $values;
    }

    /**
     * Options for relationship selects (v1 Select::relationship()->preload()).
     *
     * @return array<string, list<array{value: int|string, label: string}>>
     */
    private function options(AdminResource $definition): array
    {
        $options = [];
        foreach ($definition->fields as $field) {
            if ($field->relation === null) {
                continue;
            }

            /** @var class-string<Model> $model */
            $model = $field->relation['model'];
            $label = $field->relation['label'];
            $options[$field->name] = array_values($model::query()
                ->where($field->relation['where'] ?? [])
                ->orderBy($label)
                ->get()
                ->map(fn (Model $m): array => ['value' => $m->getKey(), 'label' => (string) $m->getAttribute($label)])
                ->all());
        }

        return $options;
    }

    private function title(AdminResource $definition, Model $record): string
    {
        $first = $definition->fields[0] ?? null;

        return $first !== null ? (string) $record->getAttribute($first->name) : (string) $record->getKey();
    }

    /**
     * v1 form rules: required, maxLength, unique slug (ignoring the record),
     * existing relation. A slug left empty on create is generated from its
     * source field, as v1 filled it while typing.
     *
     * @return array<string, mixed>
     */
    private function validated(Request $request, AdminResource $definition, ?Model $record): array
    {
        foreach ($definition->fields as $field) {
            if (! $record instanceof Model && $field->type === 'slug' && $field->slugFrom !== null && blank($request->input($field->name))) {
                $request->merge([$field->name => Str::slug((string) $request->input($field->slugFrom, ''))]);
            }
        }

        $rules = [];
        foreach ($definition->fields as $field) {
            $rules[$field->name] = $this->rules($definition, $field, $record);
        }

        $labels = collect($definition->fields)->mapWithKeys(fn (Field $f): array => [$f->name => $f->label])->all();
        $data = $request->validate($rules, [], $labels);

        foreach ($definition->fields as $field) {
            if ($field->type === 'toggle') {
                $data[$field->name] = (bool) ($data[$field->name] ?? false);
            }
        }

        return $data;
    }

    /**
     * @return list<mixed>
     */
    private function rules(AdminResource $definition, Field $field, ?Model $record): array
    {
        if ($field->type === 'toggle') {
            return ['boolean'];
        }

        $rules = [$field->required ? 'required' : 'nullable'];

        if ($field->type === 'select' && $field->relation !== null) {
            /** @var Model $related */
            $related = new $field->relation['model'];
            $rules[] = Rule::exists($related->getTable(), $related->getKeyName());

            return $rules;
        }

        $rules[] = 'string';
        if ($field->type === 'email') {
            $rules[] = 'email';
        }
        if ($field->maxLength !== null) {
            $rules[] = 'max:'.$field->maxLength;
        }
        if ($field->unique) {
            /** @var Model $model */
            $model = new $definition->model;
            $unique = Rule::unique($model->getTable(), $field->name);
            $rules[] = $record instanceof Model ? $unique->ignore($record->getKey(), $record->getKeyName()) : $unique;
        }

        return $rules;
    }
}
